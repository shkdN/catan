import { playerHarborPrivileges } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BankTradeResolution, ResolveBankTradeArgs, ResourceBag } from "./types";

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
  const wantOne = pickSingleResource(want);
  if (!giveOne || !wantOne) return null;
  if (giveOne.r === wantOne.r) return null;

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

  const takeAmount = wantOne.n;
  if (takeAmount < 1) return null;
  const requiredGive = takeAmount * rate;
  if (giveOne.n < requiredGive) return null;
  if ((game.bank[wantOne.r] ?? 0) < takeAmount) return null;

  return {
    give: giveOne.r,
    giveAmount: requiredGive,
    take: wantOne.r,
    takeAmount,
    rate,
  };
}
