import type { DevCardKind } from "@catan/shared";

export function devKindLabel(kind: DevCardKind): string {
  if (kind === "knight") return "Knight";
  if (kind === "road_building") return "Road Building";
  if (kind === "monopoly") return "Monopoly";
  if (kind === "year_of_plenty") return "Year of Plenty";
  if (kind === "vp") return "Victory Point";
  return kind;
}
