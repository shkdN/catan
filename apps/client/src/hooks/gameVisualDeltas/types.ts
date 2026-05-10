import type { Resource } from "@catan/shared";

export type FlyEndpoint =
  | { kind: "hex"; hexId: number }
  | { kind: "player"; player: number }
  | { kind: "bank" };

export type CardFlyEvent = {
  id: string;
  resource: Resource;
  from: FlyEndpoint;
  to: FlyEndpoint;
  delayMs: number;
};

export type GameVisualDeltas = {
  spawningRoadEdgeIds: Set<number>;
  spawningSettlementVertices: Set<number>;
  newCityAtVertices: Set<number>;
  cityUpgradedAtVertex: number | null;
  productionHexes: Set<number>;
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
    bankDelta: {},
    devDeckDelta: 0,
    activePlayerChanged: false,
    phaseChanged: false,
    viewerGainedDevCard: false,
    roadBuildFromByEdge: new Map(),
    cardFlyEvents: [],
  };
}
