import type { Resource } from '@catan/shared'
import type { LucideIcon } from 'lucide-react'
import { Mountain, Trees, Wheat } from 'lucide-react'
import { RESOURCE_SPRITE_SRC } from './spriteAssets'

const LUCIDE_RESOURCE: Record<'wood' | 'wheat' | 'ore', LucideIcon> = {
  wood: Trees,
  wheat: Wheat,
  ore: Mountain,
}

export type ResourceGlyphProps = {
  resource: Resource
  size: number
  strokeWidth?: number
  className?: string
}

/** Hand / bank / cost resource marker: sprite for brick & sheep, Lucide for the rest. */
export function ResourceGlyph({ resource, size, strokeWidth = 2, className }: ResourceGlyphProps) {
  const src = RESOURCE_SPRITE_SRC[resource]
  if (src) {
    const mono = resource === 'brick' || resource === 'sheep'
    const imgClass = [className, 'resource-glyph-img', mono ? 'resource-glyph-img--mono' : '']
      .filter(Boolean)
      .join(' ')
    return (
      <img
        src={src}
        width={size}
        height={size}
        className={imgClass}
        alt=""
        aria-hidden
      />
    )
  }
  const Icon = LUCIDE_RESOURCE[resource as keyof typeof LUCIDE_RESOURCE]
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden className={className} />
}
