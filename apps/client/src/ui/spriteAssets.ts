import type { Resource } from '@catan/shared'

/** Static assets from `apps/client/public/sprites`. */
export const SPRITES = {
  brick: '/sprites/brick-icon.svg',
  sheep: '/sprites/sheep-icon.svg',
  knight: '/sprites/knight-icon.svg',
  road: '/sprites/road-icon.svg',
  developmentCard: '/sprites/development-card-icon.svg',
  totalCards: '/sprites/total-cards-icon.svg',
} as const

/** Resources drawn from sprites instead of Lucide icons. */
export const RESOURCE_SPRITE_SRC: Partial<Record<Resource, string>> = {
  brick: SPRITES.brick,
  sheep: SPRITES.sheep,
}
