import type { Terrain } from "@catan/shared";
import type { GameState } from "./game-types.js";
import { playersAdjacentToHex } from "./rules-helpers.js";

function gameRnd(s: GameState): number {
  let a = (s.rngState + 0x6d2b79f5) >>> 0;
  s.rngState = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function numberHitWeight(n: number | null, terrain: Terrain): number {
  if (terrain === "desert" || n == null) return 1;
  if (n === 6 || n === 8) return 10;
  if (n === 5 || n === 9) return 6;
  if (n === 4 || n === 10) return 4;
  if (n === 3 || n === 11) return 2;
  if (n === 2 || n === 12) return 1;
  return 1;
}

type HexStats = { distinctOpponents: number; settlements: number; cities: number };

function hexOpponentStats(s: GameState, hex: number, thief: number): HexStats | null {
  const players = new Set<number>();
  let settlements = 0;
  let cities = 0;
  for (const v of s.graph.hexVertices[hex] ?? []) {
    const cp = s.cities.get(v);
    const sp = s.settlements.get(v);
    const p = cp !== undefined ? cp : sp;
    if (p === undefined || p === thief) continue;
    players.add(p);
    if (cp !== undefined) cities++;
    else settlements++;
  }
  if (players.size === 0) return null;
  return { distinctOpponents: players.size, settlements, cities };
}

type Entry = { hex: number; weight: number };

function pickWeightedHex(s: GameState, pool: Entry[]): number | null {
  if (pool.length === 0) return null;
  const total = pool.reduce((a, c) => a + c.weight, 0);
  let r = gameRnd(s) * total;
  for (const c of pool) {
    r -= c.weight;
    if (r <= 0) return c.hex;
  }
  return pool[pool.length - 1]!.hex;
}

export function pickAutoRobberHex(s: GameState, thief: number): number | null {
  const withOppNonDesert: Entry[] = [];
  const withOppDesert: Entry[] = [];
  const anyNonDesert: Entry[] = [];
  const anyHex: Entry[] = [];

  for (let h = 0; h < s.graph.hexCount; h++) {
    if (h === s.robberHex) continue;
    const terr = s.terrain[h]!;
    const nw = numberHitWeight(s.number[h] ?? null, terr);
    const stats = hexOpponentStats(s, h, thief);
    if (stats) {
      const w =
        (1 + stats.distinctOpponents) *
        (1 + stats.settlements + stats.cities * 4) *
        nw *
        nw;
      if (terr !== "desert") withOppNonDesert.push({ hex: h, weight: w });
      else withOppDesert.push({ hex: h, weight: w });
    } else {
      if (terr !== "desert") anyNonDesert.push({ hex: h, weight: nw });
      anyHex.push({ hex: h, weight: Math.max(1, nw) });
    }
  }

  return (
    pickWeightedHex(s, withOppNonDesert) ??
    pickWeightedHex(s, withOppDesert) ??
    pickWeightedHex(s, anyNonDesert) ??
    pickWeightedHex(s, anyHex)
  );
}

export function pickAutoStealVictim(s: GameState, thief: number): number | null {
  const hex = s.robberMovedTo ?? s.robberHex;
  const victims = playersAdjacentToHex(s.graph, hex, s.settlements, s.cities, thief);
  if (victims.length === 0) return null;
  const i = Math.floor(gameRnd(s) * victims.length);
  return victims[i]!;
}
