import { memo } from 'react'
import type { ResourceStackSize } from './ResourceStack'
import { SPRITES } from './spriteAssets'

type Props = {
  count: number
  size?: ResourceStackSize
  showBadge?: boolean
  title?: string
  orientation?: 'horizontal' | 'vertical'
}

const GLYPH_SIZE: Record<ResourceStackSize, number> = {
  xs: 12,
  sm: 16,
  md: 20,
  bar: 22,
}

const SIZE_CLASS: Record<ResourceStackSize, string> = {
  xs: 'resource-stack--xs',
  sm: 'resource-stack--sm',
  md: '',
  bar: 'resource-stack--bar',
}

function DevCardStackInner({
  count,
  size = 'md',
  showBadge = true,
  title,
  orientation = 'horizontal',
}: Props) {
  const safeCount = Math.max(0, count)
  const visible = Math.max(1, Math.min(safeCount, 30))
  const classes = [
    'resource-stack',
    'resource-stack--dev',
    SIZE_CLASS[size],
    orientation === 'vertical' ? 'resource-stack--vertical' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const glyph = GLYPH_SIZE[size]

  return (
    <div
      className={classes}
      style={{ ['--stack' as any]: visible } as any}
      title={title ?? 'Development cards'}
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
        <img
          className="resource-stack-dev-glyph"
          src={SPRITES.developmentCard}
          width={glyph}
          height={glyph}
          alt=""
          aria-hidden
        />
        {showBadge && safeCount > 0 ? (
          <span className="resource-stack-badge">{safeCount}</span>
        ) : null}
      </span>
    </div>
  )
}

export const DevCardStack = memo(DevCardStackInner)
