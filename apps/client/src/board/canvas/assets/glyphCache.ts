import type { Resource } from "@catan/shared";
import { RESOURCE_SPRITE_SRC } from "../../../ui/spriteAssets";

const cache = new Map<Resource, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load glyph: ${src}`));
    img.src = src;
  });
}

/** Lucide stroke icons inlined as path data so we don't need React on the canvas path. */
const LUCIDE_PATHS: Partial<Record<Resource, string[]>> = {
  wood: [
    "M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z",
    "M7 16v6",
    "M13 19v3",
    "M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5",
  ],
  wheat: [
    "M2 22 16 8",
    "M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z",
    "M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z",
    "M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z",
    "M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z",
    "M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z",
    "M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z",
    "M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z",
  ],
  ore: ["m8 3 4 8 5-5 5 15H2L8 3z"],
};

function buildLucideSvg(paths: string[], size: number, stroke: string): string {
  const inner = paths
    .map(
      (d) =>
        `<path d="${d}" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" />`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${inner}</svg>`;
}

export function loadResourceGlyph(resource: Resource, size = 22): Promise<HTMLImageElement> {
  let p = cache.get(resource);
  if (p) return p;
  p = (async () => {
    const spriteSrc = RESOURCE_SPRITE_SRC[resource];
    if (spriteSrc) {
      // brick & sheep ship as standalone sprite SVGs.
      return loadImage(spriteSrc);
    }
    const paths = LUCIDE_PATHS[resource];
    if (paths) {
      const xml = buildLucideSvg(paths, size, "#1a2433");
      return loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml));
    }
    // Fallback: empty 1x1 transparent.
    return loadImage(
      "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"></svg>`),
    );
  })();
  cache.set(resource, p);
  return p;
}

const HARBOR_RESOURCES: Resource[] = ["wood", "brick", "sheep", "wheat", "ore"];

export function preloadHarborGlyphs(size = 22): Promise<unknown> {
  return Promise.all(HARBOR_RESOURCES.map((r) => loadResourceGlyph(r, size).catch(() => null)));
}
