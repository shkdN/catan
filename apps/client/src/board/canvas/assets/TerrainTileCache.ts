import { TERRAIN_TILE_SPRITES, getPreloadedTile } from "../../../tileAssets";

export type TerrainKey = string;

const cache = new Map<string, Promise<HTMLImageElement>>();

function awaitImage(img: HTMLImageElement): Promise<HTMLImageElement> {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve(img);
  return new Promise((resolve, reject) => {
    const onLoad = () => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
      resolve(img);
    };
    const onError = () => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
      reject(new Error(`Failed to load tile image: ${img.src}`));
    };
    img.addEventListener("load", onLoad);
    img.addEventListener("error", onError);
  });
}

function loadOne(href: string): Promise<HTMLImageElement> {
  let p = cache.get(href);
  if (p) return p;
  const existing = getPreloadedTile(href);
  if (existing) {
    p = awaitImage(existing);
  } else {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load tile image: ${href}`));
      img.src = href;
    });
  }
  cache.set(href, p);
  return p;
}

let allReady: Promise<Record<TerrainKey, HTMLImageElement>> | null = null;

export function loadTerrainTiles(): Promise<Record<TerrainKey, HTMLImageElement>> {
  if (allReady) return allReady;
  const entries = Object.entries(TERRAIN_TILE_SPRITES);
  allReady = Promise.all(entries.map(([k, href]) => loadOne(href).then((img) => [k, img] as const)))
    .then((pairs) => Object.fromEntries(pairs) as Record<TerrainKey, HTMLImageElement>);
  return allReady;
}

const PAPER_TILE_HREF = "/textures/paper-tile.svg";
let paperTilePromise: Promise<HTMLImageElement> | null = null;
export function loadPaperTile(): Promise<HTMLImageElement> {
  if (paperTilePromise) return paperTilePromise;
  paperTilePromise = loadOne(PAPER_TILE_HREF);
  return paperTilePromise;
}
