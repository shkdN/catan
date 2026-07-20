import type { Resource } from '@catan/shared'
import { RESOURCES } from '@catan/shared'
import { ResourceStack } from './ResourceStack'
import { SPRITES } from './spriteAssets'

type Props = {
  counts: Record<Resource, number>
  total: number
  /** Compact horizontal strip for the bottom action bar */
  layout?: 'panel' | 'bar'
  /** Bar layout only: called when the user clicks a resource stack. Makes stacks buttons. */
  onResourceClick?: (r: Resource) => void
  /** Bar layout only: per-resource tooltip text shown when clickable. */
  clickTitle?: (r: Resource) => string
}

export function ResourceStrip({
  counts,
  total,
  layout = 'panel',
  onResourceClick,
  clickTitle,
}: Props) {
  const interactive = layout === 'bar' && typeof onResourceClick === 'function'

  function renderBarItem(r: Resource, n: number) {
    const stack = <ResourceStack resource={r} count={n} size="bar" />
    if (!interactive) return <div key={r}>{stack}</div>
    return (
      <button
        key={r}
        type="button"
        className="resource-stack-btn"
        onClick={() => onResourceClick?.(r)}
        title={clickTitle ? clickTitle(r) : `Add 1 ${r} to trade`}
      >
        {stack}
      </button>
    )
  }

  if (layout === 'bar') {
    const held = RESOURCES.filter((r) => (counts[r] ?? 0) > 0)
    const empty = RESOURCES.filter((r) => (counts[r] ?? 0) <= 0)
    return (
      <div className="resource-strip-bar-wrap">
        <div className="resource-strip resource-strip--bar">
          {held.map((r) => renderBarItem(r, counts[r] ?? 0))}
          {empty.map((r) => (
            <div
              key={`fly-${r}`}
              className={`resource-stack resource-stack--${r} resource-stack--bar resource-stack--fly-anchor`}
              aria-hidden
            />
          ))}
          <span className="resource-strip-bar-total" title="Total cards">
            <img
              className="resource-strip-bar-total-icon"
              src={SPRITES.totalCards}
              width={20}
              height={20}
              alt=""
              aria-hidden
            />
            {total}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <h3>Hand</h3>
      <div className="resource-strip">
        {RESOURCES.map((r) => {
          const n = counts[r] ?? 0
          return (
            <div key={r} className="resource-chip" title={r}>
              <ResourceStack resource={r} count={n} />
              <span className="name">{r}</span>
            </div>
          )
        })}
      </div>
      <div className="divider" />
      <div className="card-muted" style={{ fontWeight: 600 }}>
        Total cards: {total}
      </div>
    </div>
  )
}
