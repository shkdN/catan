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
  function ResourceStack({ r, n }: { r: Resource; n: number }) {
    const visible = Math.max(1, Math.min(n, 6))
    return (
      <div
        className={`resource-stack resource-stack--${r}${
          layout === 'bar' ? ' resource-stack--bar' : ''
        }`}
        style={{ ['--stack' as any]: visible } as any}
        title={r}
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
          <ResourceGlyph
            resource={r}
            size={layout === 'bar' ? 22 : 20}
            strokeWidth={2}
          />
          <span className="resource-stack-badge">{n}</span>
        </span>
      </div>
    )
  }

  const strip = (
    <div
      className={`resource-strip${layout === 'bar' ? ' resource-strip--bar' : ''}`}
    >
      {layout === 'bar'
        ? RESOURCES.filter((r) => (counts[r] ?? 0) > 0).map((r) => (
            <ResourceStack key={r} r={r} n={counts[r] ?? 0} />
          ))
        : RESOURCES.map((r) => {
            const n = counts[r] ?? 0
            return (
              <div key={r} className="resource-chip" title={r}>
                <ResourceStack r={r} n={n} />
                <span className="name">{r}</span>
              </div>
            )
          })}
    </div>
  )

  if (layout === 'bar') {
    return (
      <div className="resource-strip-bar-wrap">
        <div className="resource-strip resource-strip--bar">
          {RESOURCES.filter((r) => (counts[r] ?? 0) > 0).map((r) => (
            <ResourceStack key={r} r={r} n={counts[r] ?? 0} />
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
      {strip}
      <div className="divider" />
      <div className="card-muted" style={{ fontWeight: 600 }}>
        Total cards: {total}
      </div>
    </div>
  )
}
