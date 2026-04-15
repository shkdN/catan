import type { Resource } from '@catan/shared'
import { RESOURCES } from '@catan/shared'
import { ResourceGlyph } from './ResourceGlyph'
import { SPRITES } from './spriteAssets'

type Props = {
  counts: Record<Resource, number>
  total: number
  /** Compact horizontal strip for the bottom action bar */
  layout?: 'panel' | 'bar'
}

export function ResourceStrip({ counts, total, layout = 'panel' }: Props) {
  const strip = (
    <div
      className={`resource-strip${layout === 'bar' ? ' resource-strip--bar' : ''}`}
    >
      {RESOURCES.map((r) => {
        return (
          <div key={r} className="resource-chip" title={r}>
            <ResourceGlyph
              resource={r}
              size={layout === 'bar' ? 22 : 20}
              strokeWidth={2}
            />
            {layout === 'panel' ? <span className="name">{r}</span> : null}
            <span className="count">{counts[r] ?? 0}</span>
          </div>
        )
      })}
    </div>
  )

  if (layout === 'bar') {
    return (
      <div className="resource-strip-bar-wrap">
        {strip}
        <span className="resource-strip-bar-total" title="Total cards">
          <img
            className="resource-strip-bar-total-icon"
            src={SPRITES.totalCards}
            width={16}
            height={16}
            alt=""
            aria-hidden
          />
          {total}
        </span>
      </div>
    )
  }

  return (
    <div className="card">
      <h3>Hand</h3>
      {strip}
      <div className="divider" />
      <div className="card-muted" style={{ fontWeight: 600 }}>
        Total cards: {total}
      </div>
    </div>
  )
}
