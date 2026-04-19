import type { BoardGraph, GameState } from "@catan/engine";
import { vertexPixel } from "@catan/engine";
import type { PlayerColorIndex } from "@catan/shared";
import type { GameVisualDeltas } from "../hooks/gameVisualDeltas/types";
import { colorSlotForPlayer, PLAYER_FILL, PLAYER_STROKE } from "../playerColorTheme";
import type { BoardRoadLayoutItem } from "./types";

const ROAD_END_OVERLAP = 3.75;

export function layoutBoardRoads(
  graph: BoardGraph,
  roads: GameState["roads"],
  hexSize: number,
  visualDeltas: GameVisualDeltas,
  playerColorIndices: readonly (PlayerColorIndex | undefined)[] | null | undefined,
): BoardRoadLayoutItem[] {
  return [...roads.entries()].map(([eid, pl]) => {
    const [v0, v1] = graph.edgeVertices[eid]!;
    const px0 = vertexPixel(graph, v0, hexSize);
    const px1 = vertexPixel(graph, v1, hexSize);
    const fromV = visualDeltas.roadBuildFromByEdge.get(eid);
    const fromA = fromV === v0 ? px0 : fromV === v1 ? px1 : null;
    const pStart = fromA ? fromA : px0;
    const pEnd = fromA ? (fromV === v0 ? px1 : px0) : px1;
    const edgeLen = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y) || 1;
    const renderLength = edgeLen + 2 * ROAD_END_OVERLAP;
    const spawnR = visualDeltas.spawningRoadEdgeIds.has(eid);
    const slot = colorSlotForPlayer(pl, playerColorIndices);
    const fill = PLAYER_FILL[slot]!;
    const stroke = PLAYER_STROKE[slot]!;
    const mx = (pStart.x + pEnd.x) / 2;
    const my = (pStart.y + pEnd.y) / 2;
    const ang = (Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x) * 180) / Math.PI;
    return {
      eid,
      renderLength,
      spawnR,
      fill,
      stroke,
      mx,
      my,
      ang,
    };
  });
}
