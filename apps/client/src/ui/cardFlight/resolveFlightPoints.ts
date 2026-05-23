import type { Resource } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import { hexCenterPixel } from "@catan/engine";
import type { CardFlyEvent, FlyEndpoint } from "../../hooks/gameVisualDeltas/types";

export type Point = { x: number; y: number };

export type ResolvedFlight = CardFlyEvent & {
  fromPoint: Point;
  toPoint: Point;
};

export type ResolverContext = {
  graph: BoardGraph;
  svg: SVGSVGElement | null;
  viewerIndex: number;
};

const HEX_SIZE = 72;

function svgPointToViewport(svg: SVGSVGElement, x: number, y: number): Point | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const p = svg.createSVGPoint();
  p.x = x;
  p.y = y;
  const t = p.matrixTransform(ctm);
  return { x: t.x, y: t.y };
}

function elementCenter(el: Element | null): Point | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function resolvePlayerPoint(
  player: number,
  resource: Resource,
  viewerIndex: number,
): Point | null {
  if (player === viewerIndex) {
    const stack = document.querySelector(
      `.resource-strip--bar .resource-stack--${resource}`,
    );
    return (
      elementCenter(stack) ?? elementCenter(document.querySelector(".resource-strip-bar-wrap"))
    );
  }
  const card = document.querySelector(`.player-roster-card[data-player-index="${player}"]`);
  if (!card) return null;
  return elementCenter(card.querySelector(".player-roster-stat")) ?? elementCenter(card);
}

function resolveBankPoint(resource: Resource): Point | null {
  const stack = document.querySelector(`.bank-strip .resource-stack--${resource}`);
  return elementCenter(stack) ?? elementCenter(document.querySelector(".bank-strip"));
}

function resolveHexPoint(graph: BoardGraph, svg: SVGSVGElement, hexId: number): Point | null {
  const center = hexCenterPixel(graph, hexId, HEX_SIZE);
  return svgPointToViewport(svg, center.x, center.y);
}

export function resolveEndpoint(
  endpoint: FlyEndpoint,
  resource: Resource,
  viewerIndex: number,
  svg: SVGSVGElement,
  graph: BoardGraph,
): Point | null {
  switch (endpoint.kind) {
    case "hex":
      return resolveHexPoint(graph, svg, endpoint.hexId);
    case "player":
      return resolvePlayerPoint(endpoint.player, resource, viewerIndex);
    case "bank":
      return resolveBankPoint(resource);
    case "devDeck":
      return (
        elementCenter(document.querySelector('[data-fly-anchor="dev-deck"]')) ??
        elementCenter(document.querySelector(".bank-strip"))
      );
  }
}

export function resolveFlightPoints(
  event: CardFlyEvent,
  ctx: ResolverContext,
): ResolvedFlight | null {
  if (!ctx.svg) return null;
  const fromPoint = resolveEndpoint(event.from, event.resource, ctx.viewerIndex, ctx.svg, ctx.graph);
  const toPoint = resolveEndpoint(event.to, event.resource, ctx.viewerIndex, ctx.svg, ctx.graph);
  if (!fromPoint || !toPoint) return null;
  return { ...event, fromPoint, toPoint };
}
