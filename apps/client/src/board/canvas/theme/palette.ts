import type { MapTheme } from "../../../ui/mapThemeToggle.types";

export type ThemePalette = {
  oceanStops: Array<{ offset: number; color: string }>;
  godRayStops: Array<{ offset: number; color: string }>;
  waveStroke: string;
  waveOpacity: number;
  beachOuter: string;
  beachOuterOpacity: number;
  beachMid: string;
  beachMidOpacity: number;
  beachInner: string;
  paperOverlayOpacity: number;
  hexSkinFilter: string; // CSS filter string applied via ctx.filter for the hex blit
  fringeStroke: string;
  fringeOpacity: number;
  pierStroke: string;
  pierOpacity: number;
  pierShadowAlpha: number;
  harborChipFill: string;
  harborChipStroke: string;
  harborChipShadowAlpha: number;
  harborChipText: string;
  brickPatternBase: string;
  brickPatternRows: [string, string, string, string];
  brickPatternMortar: string;
  brickBaseOpacity: number;
  wallStopTop: string;
  wallStopBottom: string;
  pillarBody: string;
  pillarCap: string;
  deckShadeStops: Array<{ offset: number; color: string }>;
};

export const DAY_PALETTE: ThemePalette = {
  oceanStops: [
    { offset: 0, color: "#9fe1ff" },
    { offset: 0.38, color: "#72c6f1" },
    { offset: 0.72, color: "#4ca3d0" },
    { offset: 1, color: "#357ea8" },
  ],
  godRayStops: [
    { offset: 0, color: "rgba(242,193,115,0.18)" },
    { offset: 0.45, color: "rgba(181,140,63,0.06)" },
    { offset: 1, color: "rgba(0,0,0,0)" },
  ],
  waveStroke: "#ffffff",
  waveOpacity: 0.55,
  beachOuter: "#9ed7ea",
  beachOuterOpacity: 0.7,
  beachMid: "#efdca2",
  beachMidOpacity: 0.95,
  beachInner: "#b08a4a",
  paperOverlayOpacity: 0.2,
  hexSkinFilter: "saturate(1.16) contrast(1.04) brightness(1.08)",
  fringeStroke: "#8a6536",
  fringeOpacity: 0.45,
  pierStroke: "#5b3a22",
  pierOpacity: 0.95,
  pierShadowAlpha: 0,
  harborChipFill: "#f3e9c6",
  harborChipStroke: "#5b3a22",
  harborChipShadowAlpha: 0.45,
  harborChipText: "#3a2412",
  brickPatternBase: "#c8c0b2",
  brickPatternRows: ["#dcc8b4", "#d8caba", "#d9c4ae", "#d3bfaa"],
  brickPatternMortar: "#a89888",
  brickBaseOpacity: 0.38,
  wallStopTop: "#cfc4b6",
  wallStopBottom: "#b8aea2",
  pillarBody: "#a86858",
  pillarCap: "#c9c0b6",
  deckShadeStops: [
    { offset: 0, color: "rgba(196,184,168,0.14)" },
    { offset: 0.48, color: "rgba(0,0,0,0)" },
    { offset: 1, color: "rgba(42,32,24,0.09)" },
  ],
};

export const NIGHT_PALETTE: ThemePalette = {
  oceanStops: [
    { offset: 0, color: "#15384d" },
    { offset: 0.4, color: "#0c2638" },
    { offset: 0.75, color: "#061622" },
    { offset: 1, color: "#02080e" },
  ],
  godRayStops: [
    { offset: 0, color: "rgba(242,193,115,0.18)" },
    { offset: 0.45, color: "rgba(181,140,63,0.06)" },
    { offset: 1, color: "rgba(0,0,0,0)" },
  ],
  waveStroke: "#c5dde8",
  waveOpacity: 0.55,
  beachOuter: "#243542",
  beachOuterOpacity: 0.48,
  beachMid: "#3d3628",
  beachMidOpacity: 0.68,
  beachInner: "#1f1912",
  paperOverlayOpacity: 0.12,
  hexSkinFilter: "saturate(0.96) contrast(1.08) brightness(0.88)",
  fringeStroke: "#8a6536",
  fringeOpacity: 0.4,
  pierStroke: "#d9e5e8",
  pierOpacity: 0.9,
  pierShadowAlpha: 0.55,
  harborChipFill: "#0d1210",
  harborChipStroke: "rgba(106,171,126,0.32)",
  harborChipShadowAlpha: 0.45,
  harborChipText: "#d5e0dc",
  brickPatternBase: "#353028",
  brickPatternRows: ["#5c5248", "#565048", "#5e5448", "#584e44"],
  brickPatternMortar: "#242018",
  brickBaseOpacity: 0.55,
  wallStopTop: "#7e7a76",
  wallStopBottom: "#454240",
  pillarBody: "#7a4838",
  pillarCap: "#7d7874",
  deckShadeStops: [
    { offset: 0, color: "rgba(122,112,104,0.08)" },
    { offset: 0.5, color: "rgba(0,0,0,0)" },
    { offset: 1, color: "rgba(26,20,16,0.07)" },
  ],
};

export function paletteFor(theme: MapTheme): ThemePalette {
  return theme === "night" ? NIGHT_PALETTE : DAY_PALETTE;
}

export const ENABLE_HIGHLIGHT_PULSE = true;
