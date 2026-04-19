import { playerHarborPrivileges } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type {
  BankTradeResolution,
  BankTradeTake,
  ResolveBankTradeArgs,
  ResourceBag,
} from "./types";

function pickSingleResource(bag: ResourceBag): { r: Resource; n: number } | null {
  let found: { r: Resource; n: number } | null = null;
  for (const r of RESOURCES) {
    const n = bag[r] ?? 0;
    if (n <= 0) continue;
    if (found) return null;
    found = { r, n };
  }
  return found;
}

function listNonZero(bag: ResourceBag): BankTradeTake[] {
  const out: BankTradeTake[] = [];
  for (const r of RESOURCES) {
    const n = bag[r] ?? 0;
    if (n > 0) out.push({ resource: r, amount: n });
  }
  return out;
}

function bestRateFor(
  resource: Resource,
  privileges: { twoForOne: Set<Resource>; threeForOne: boolean },
): 2 | 3 | 4 {
  if (privileges.twoForOne.has(resource)) return 2;
  if (privileges.threeForOne) return 3;
  return 4;
}

export function resolveBankTrade({
  game,
  playerIndex,
  give,
  want,
}: ResolveBankTradeArgs): BankTradeResolution | null {
  const giveOne = pickSingleResource(give);
  if (!giveOne) return null;

  const takes = listNonZero(want);
  if (takes.length === 0) return null;
  if (takes.some((t) => t.resource === giveOne.r)) return null;

  const playerRes = game.resources[playerIndex];
  if (!playerRes) return null;
  if ((playerRes[giveOne.r] ?? 0) < giveOne.n) return null;

  const privileges = playerHarborPrivileges(
    game.graph,
    game.settlements,
    game.cities,
    playerIndex,
  );
  const rate = bestRateFor(giveOne.r, privileges);

  const totalTake = takes.reduce((s, t) => s + t.amount, 0);
  if (totalTake < 1) return null;
  const requiredGive = totalTake * rate;
  if (giveOne.n < requiredGive) return null;

  for (const t of takes) {
    if ((game.bank[t.resource] ?? 0) < t.amount) return null;
  }

  return {
    give: giveOne.r,
    giveAmount: requiredGive,
    takes,
    totalTake,
    rate,
  };
}
