import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";

export function emptyResourceBag(): Record<Resource, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

export function bagTotal(b: Record<Resource, number>): number {
  return RESOURCES.reduce((s, r) => s + (b[r] ?? 0), 0);
}

export function toPartialOffer(b: Record<Resource, number>): Partial<Record<Resource, number>> {
  const o: Partial<Record<Resource, number>> = {};
  for (const r of RESOURCES) {
    const n = b[r] ?? 0;
    if (n > 0) o[r] = n;
  }
  return o;
}
