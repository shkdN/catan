import type { Resource } from "@catan/shared";

export type FlyEndpoint =
  | { kind: "hex"; hexId: number }
  | { kind: "player"; player: number }
  | { kind: "bank" }
  /** The dev-card pile in the bank UI — used as the source of dev-card flights. */
  | { kind: "devDeck" };

export type CardFlyEvent = {
  id: string;
  resource: Resource;
  from: FlyEndpoint;
  to: FlyEndpoint;
  delayMs: number;
  /**
   * When false, the card is rendered face-down for this viewer (private steal/discard).
   * The `resource` field is still populated (used by layout + per-resource displayedResources math)
   * but must not be displayed.
   */
  revealed: boolean;
  /**
   * When true, the card skips its fly-in pop and starts already airborne — set
   * for the flight spawned to continue a redirected card toward the bank.
   */
  noIntro?: boolean;
};

export type GameVisualDeltas = {
  spawningRoadEdgeIds: Set<number>;
  spawningSettlementVertices: Set<number>;
  newCityAtVertices: Set<number>;
  cityUpgradedAtVertex: number | null;
  productionHexes: Set<number>;
  revealingFogHexes: Set<number>;
  bankDelta: Partial<Record<Resource, number>>;
  devDeckDelta: number;
  activePlayerChanged: boolean;
  phaseChanged: boolean;
  viewerGainedDevCard: boolean;
  roadBuildFromByEdge: Map<number, number>;
  cardFlyEvents: CardFlyEvent[];
};

export function emptyGameVisualDeltas(): GameVisualDeltas {
  return {
    spawningRoadEdgeIds: new Set(),
    spawningSettlementVertices: new Set(),
    newCityAtVertices: new Set(),
    cityUpgradedAtVertex: null,
    productionHexes: new Set(),
    revealingFogHexes: new Set(),
    bankDelta: {},
    devDeckDelta: 0,
    activePlayerChanged: false,
    phaseChanged: false,
    viewerGainedDevCard: false,
    roadBuildFromByEdge: new Map(),
    cardFlyEvents: [],
  };
}
