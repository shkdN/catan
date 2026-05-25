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

/** Lobby help-tooltip copy for the board map selector and the Israel terrain modes. */

export const MAP_VARIANT_HELP: HelpLine[] = [
  {
    text: "Israel — a 40-hex board shaped like the country, from the Galilee in the north down to Eilat. Seats up to 8 settlers.",
  },
  {
    text: "Harbors line the Mediterranean coast and the Red Sea at Eilat.",
  },
];

export const TERRAIN_MODE_HELP: HelpLine[] = [
  {
    label: "Random",
    text: "resources and numbers are shuffled freely each game.",
  },
  {
    label: "Themed regions",
    text: "a desert-and-ore Negev, a green Galilee, a grain-belt coast — reshuffled each game.",
  },
  {
    label: "Fixed thematic",
    text: "one hand-designed layout, identical every game.",
  },
];

/** Lobby help-tooltip copy for the "Crazy numbers" toggle. */

export const CRAZY_NUMBERS_HELP: HelpLine[] = [
  {
    text: "Every few turns the board's number tokens jump to new hexes, so resource production keeps shifting.",
  },
  {
    text: "The number sets how many player turns pass between each shuffle.",
  },
];
