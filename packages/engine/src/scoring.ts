import type { BoardGraph } from "./board-graph.js";

function opponentOnVertex(
  v: number,
  playerIndex: number,
  settlements: Map<number, number>,
  cities: Map<number, number>,
): boolean {
  const s = settlements.get(v);
  const c = cities.get(v);
  if (s !== undefined && s !== playerIndex) return true;
  if (c !== undefined && c !== playerIndex) return true;
  return false;
}

/** Longest road length for one player (max road segments in a chain; cannot pass through opponent intersection). */
export function longestRoadLength(
  graph: BoardGraph,
  playerIndex: number,
  roads: Map<number, number>,
  settlements: Map<number, number>,
  cities: Map<number, number>,
): number {
  const myEdges: number[] = [];
  roads.forEach((p, e) => {
    if (p === playerIndex) myEdges.push(e);
  });
  if (myEdges.length === 0) return 0;

  let best = 0;

  function otherEnd(eid: number, v: number): number {
    const [a, b] = graph.edgeVertices[eid];
    return a === v ? b : a;
  }

  function dfsAlong(vertex: number, visited: Set<number>, length: number): void {
    if (length > best) best = length;
    if (opponentOnVertex(vertex, playerIndex, settlements, cities)) return;
    for (const eid of myEdges) {
      if (visited.has(eid)) continue;
      const [a, b] = graph.edgeVertices[eid];
      if (a !== vertex && b !== vertex) continue;
      const u = otherEnd(eid, vertex);
      visited.add(eid);
      if (opponentOnVertex(u, playerIndex, settlements, cities)) {
        if (length + 1 > best) best = length + 1;
      } else {
        dfsAlong(u, visited, length + 1);
      }
      visited.delete(eid);
    }
  }

  for (const eid of myEdges) {
    const [a, b] = graph.edgeVertices[eid];
    dfsAlong(a, new Set([eid]), 1);
    dfsAlong(b, new Set([eid]), 1);
  }

  return best;
}

export function computeLongestRoadHolder(
  graph: BoardGraph,
  playerCount: number,
  roads: Map<number, number>,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  currentHolder: number | null,
): { holder: number | null; length: number } {
  const lengths = Array.from({ length: playerCount }, (_, i) =>
    longestRoadLength(graph, i, roads, settlements, cities),
  );
  const max = Math.max(0, ...lengths);
  if (max < 5) return { holder: null, length: max };
  const ties = lengths.map((l, i) => (l === max ? i : -1)).filter((i) => i >= 0);
  if (ties.length === 1) return { holder: ties[0]!, length: max };
  if (currentHolder !== null && ties.includes(currentHolder))
    return { holder: currentHolder, length: max };
  return { holder: null, length: max };
}

export function computeLargestArmyHolder(
  playedKnights: readonly number[],
  currentHolder: number | null,
): {
  holder: number | null;
  size: number;
} {
  const max = Math.max(0, ...playedKnights);
  if (max < 3) return { holder: null, size: max };
  const ties = playedKnights.map((k, i) => (k === max ? i : -1)).filter((i) => i >= 0);
  if (ties.length === 1) return { holder: ties[0]!, size: max };
  // Tie at the top: the player who reached this count first keeps the award.
  // Since this helper is called after every knight play, that player is the
  // current holder — preserve them when they're in the tie. (Mirrors the
  // longest-road rule above; previously the award was incorrectly cleared
  // on tie, so neither player got Largest Army.)
  if (currentHolder !== null && ties.includes(currentHolder))
    return { holder: currentHolder, size: max };
  return { holder: null, size: max };
}
