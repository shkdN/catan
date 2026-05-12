import { describe, expect, it } from "vitest";
import { createGameState } from "@catan/engine";
import type { GameState } from "@catan/engine";
import {
  chooseBotMainPhaseDev,
  chooseBotPreRollDev,
} from "./bot-dev.js";

function mainGameWithSettlement(): GameState {
  const g = createGameState(2, 42, true, 10);
  g.phase = "MAIN";
  g.dice = [3, 4];
  for (let p = 0; p < g.playerCount; p++) {
    g.resources[p] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  }
  const firstVertex = g.graph.hexVertices[0]![0]!;
  g.settlements.set(firstVertex, 0);
  g.settlementsBuilt[0] = 1;
  g.robberHex = 0;
  return g;
}

describe("chooseBotPreRollDev", () => {
  it("plays a knight before rolling when the robber sits on our hex", () => {
    const g = mainGameWithSettlement();
    g.phase = "PRE_ROLL";
    g.dice = null;
    g.devHands[0] = [{ id: "k1", kind: "knight", boughtOnTurn: g.turnNumber - 1 }];
    const cmd = chooseBotPreRollDev(g, 0);
    expect(cmd?.type).toBe("PLAY_DEV_BEFORE_ROLL");
  });

  it("does not play a knight bought this turn", () => {
    const g = mainGameWithSettlement();
    g.phase = "PRE_ROLL";
    g.dice = null;
    g.devHands[0] = [{ id: "k1", kind: "knight", boughtOnTurn: g.turnNumber }];
    const cmd = chooseBotPreRollDev(g, 0);
    expect(cmd).toBeNull();
  });

  it("does not play knight when robber is not on our hex", () => {
    const g = mainGameWithSettlement();
    g.phase = "PRE_ROLL";
    g.dice = null;
    g.robberHex = g.graph.hexCount - 1;
    g.devHands[0] = [{ id: "k1", kind: "knight", boughtOnTurn: g.turnNumber - 1 }];
    const cmd = chooseBotPreRollDev(g, 0);
    expect(cmd).toBeNull();
  });
});

describe("chooseBotMainPhaseDev", () => {
  it("plays monopoly when opponents hold a big stack of one resource", () => {
    const g = mainGameWithSettlement();
    g.resources[1] = { wood: 0, brick: 0, sheep: 0, wheat: 5, ore: 0 };
    g.devHands[0] = [
      { id: "m1", kind: "monopoly", boughtOnTurn: g.turnNumber - 1 },
    ];
    const cmd = chooseBotMainPhaseDev(g, 0);
    expect(cmd?.type).toBe("PLAY_MONOPOLY");
    if (cmd && cmd.type === "PLAY_MONOPOLY") {
      expect(cmd.resource).toBe("wheat");
    }
  });

  it("plays year of plenty when in need of high value resources", () => {
    const g = mainGameWithSettlement();
    g.devHands[0] = [
      { id: "y1", kind: "year_of_plenty", boughtOnTurn: g.turnNumber - 1 },
    ];
    const cmd = chooseBotMainPhaseDev(g, 0);
    expect(cmd?.type).toBe("PLAY_YEAR_OF_PLENTY");
  });

  it("does not play a dev card already played this turn", () => {
    const g = mainGameWithSettlement();
    g.devPlayedThisTurn = true;
    g.devHands[0] = [
      { id: "m1", kind: "monopoly", boughtOnTurn: g.turnNumber - 1 },
    ];
    expect(chooseBotMainPhaseDev(g, 0)).toBeNull();
  });

  it("plays knight aggressively when a rich opponent sits on a hot hex", () => {
    const g = mainGameWithSettlement();
    /** Move the robber off our hex so we're not just being defensive. */
    let safeHex = g.graph.hexCount - 1;
    for (let h = 0; h < g.graph.hexCount; h++) {
      const verts = g.graph.hexVertices[h] ?? [];
      if (!verts.some((v) => g.settlements.get(v) === 0 || g.cities.get(v) === 0)) {
        safeHex = h;
        break;
      }
    }
    g.robberHex = safeHex;
    /** Find a 6/8 hex away from us and put a rich opponent on it. */
    let placed = false;
    for (let h = 0; h < g.graph.hexCount; h++) {
      if (h === safeHex) continue;
      if (g.number[h] !== 6 && g.number[h] !== 8) continue;
      const verts = g.graph.hexVertices[h] ?? [];
      if (verts.some((v) => g.settlements.get(v) === 0 || g.cities.get(v) === 0)) continue;
      const free = verts.find(
        (v) => !g.settlements.has(v) && !g.cities.has(v),
      );
      if (free == null) continue;
      g.settlements.set(free, 1);
      g.settlementsBuilt[1] = 1;
      placed = true;
      break;
    }
    if (!placed) return;
    g.resources[1] = { wood: 0, brick: 0, sheep: 0, wheat: 6, ore: 0 };
    g.devHands[0] = [
      { id: "k1", kind: "knight", boughtOnTurn: g.turnNumber - 1 },
    ];
    const cmd = chooseBotMainPhaseDev(g, 0);
    expect(cmd?.type).toBe("PLAY_KNIGHT");
  });
});
