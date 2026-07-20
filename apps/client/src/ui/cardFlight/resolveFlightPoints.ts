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

function firstMeasurableCenter(selector: string): Point | null {
  const nodes = document.querySelectorAll(selector);
  for (const el of nodes) {
    const point = elementCenter(el);
    if (point) return point;
  }
  return null;
}

function boardFrameFallback(edge: "top" | "bottom"): Point | null {
  const frame = document.querySelector(".board-frame");
  const rect = frame?.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return null;
  return {
    x: rect.left + rect.width / 2,
    y: edge === "top" ? rect.top + 28 : rect.bottom - 28,
  };
}

export function resolvePlayerPoint(
  player: number,
  resource: Resource,
  viewerIndex: number,
): Point | null {
  if (player === viewerIndex) {
    return (
      firstMeasurableCenter(`.resource-strip--bar .resource-stack--${resource}`) ??
      firstMeasurableCenter(".resource-strip--bar .resource-stack") ??
      firstMeasurableCenter(".resource-strip-bar-wrap") ??
      firstMeasurableCenter(".bottom-bar-hand") ??
      boardFrameFallback("bottom")
    );
  }
  return (
    firstMeasurableCenter(
      `.player-roster-card[data-player-index="${player}"] .player-roster-stat`,
    ) ??
    firstMeasurableCenter(`.player-roster-card[data-player-index="${player}"]`) ??
    boardFrameFallback("top")
  );
}

function resolveBankPoint(resource: Resource): Point | null {
  return (
    firstMeasurableCenter(`.bank-strip .resource-stack--${resource}`) ??
    firstMeasurableCenter(".bank-strip") ??
    firstMeasurableCenter(`[data-fly-anchor="bank-${resource}"]`) ??
    firstMeasurableCenter('[data-fly-anchor="bank"]') ??
    boardFrameFallback("top")
  );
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
        firstMeasurableCenter('.bank-strip [data-fly-anchor="dev-deck"]') ??
        firstMeasurableCenter('[data-fly-anchor="dev-deck"]') ??
        firstMeasurableCenter(".bank-strip") ??
        boardFrameFallback("top")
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
