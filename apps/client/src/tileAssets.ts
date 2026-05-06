/** Terrain hex art in `public/tiles/`. Single source for Board + startup preload. */
export const TERRAIN_TILE_SPRITES: Record<string, string> = {
  wood: '/tiles/wood.png',
  brick: '/tiles/brick.png',
  sheep: '/tiles/sheep.png',
  wheat: '/tiles/wheat.png',
  ore: '/tiles/ore.png',
  desert: '/tiles/desert.png',
}

const uniqueHrefs = [...new Set(Object.values(TERRAIN_TILE_SPRITES))]

const preloadedImages = new Map<string, HTMLImageElement>()

/**
 * Warm the HTTP cache (and decode raster) as soon as the bundle runs so the
 * board does not flash unloaded tiles on first paint. Keep references so the
 * canvas renderer can reuse the already-decoded HTMLImageElement instances.
 */
export function preloadTerrainTiles(): void {
  if (typeof document === 'undefined') return
  for (const href of uniqueHrefs) {
    if (preloadedImages.has(href)) continue
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = href
    document.head.appendChild(link)
    const img = new Image()
    img.decoding = 'async'
    img.src = href
    preloadedImages.set(href, img)
  }
}

/** Returns the preloaded Image object for a tile href, if available. */
export function getPreloadedTile(href: string): HTMLImageElement | undefined {
  return preloadedImages.get(href)
}
