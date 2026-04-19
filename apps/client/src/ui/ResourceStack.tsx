import type { Resource } from '@catan/shared'
import { ResourceGlyph } from './ResourceGlyph'

export type ResourceStackSize = 'sm' | 'md' | 'bar'

type Props = {
  resource: Resource
  count: number
  size?: ResourceStackSize
  showBadge?: boolean
  title?: string
}

const GLYPH_SIZE: Record<ResourceStackSize, number> = {
  sm: 16,
  md: 20,
  bar: 22,
}

export function ResourceStack({
  resource,
  count,
  size = 'md',
  showBadge = true,
  title,
}: Props) {
  const safeCount = Math.max(0, count)
  const visible = Math.max(1, Math.min(safeCount, 6))
  const sizeClass =
    size === 'bar' ? 'resource-stack--bar' : size === 'sm' ? 'resource-stack--sm' : ''
  const classes = ['resource-stack', `resource-stack--${resource}`, sizeClass]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={classes}
      style={{ ['--stack' as any]: visible } as any}
      title={title ?? resource}
    >
      {Array.from({ length: visible }, (_, i) => (
        <span
          key={i}
          className="resource-stack-card"
          style={{ ['--i' as any]: i } as any}
          aria-hidden
        />
      ))}
      <span className="resource-stack-top" aria-hidden>
        <ResourceGlyph resource={resource} size={GLYPH_SIZE[size]} strokeWidth={2} />
        {showBadge && safeCount > 0 ? (
          <span className="resource-stack-badge">{safeCount}</span>
        ) : null}
      </span>
    </div>
  )
}
