/** One line of tooltip help. `label` (e.g. "On" / "Off") renders emphasised. */
export type HelpLine = { label?: string; text: string };

/** Lobby help-tooltip copy for the Fog of War game mode and its two toggles. */

export const FOG_MODE_HELP: HelpLine[] = [
  {
    text: "The board starts shrouded — hexes uncover as your roads and settlements reach them.",
  },
  {
    text: "The first player to reveal a producing hex earns a pioneer bonus.",
  },
];

export const FOG_COVERAGE_HELP: HelpLine[] = [
  {
    label: "On",
    text: "the whole board starts hidden; even the opening placements are blind.",
  },
  {
    label: "Off",
    text: "only the rim is shrouded; the centre of the board starts visible.",
  },
];

export const FOG_VISIBILITY_HELP: HelpLine[] = [
  {
    label: "On",
    text: "you see only hexes near your own roads and settlements.",
  },
  {
    label: "Off",
    text: "discoveries are shared; a hex anyone uncovers becomes visible to everyone.",
  },
];

/** Lobby help-tooltip copy for the Israel board map. */
export const BOARD_MAP_HELP: HelpLine[] = [
  {
    text: "A larger board shaped like the map of Israel — 26 hexes, from the Galilee panhandle down to Eilat.",
  },
];
