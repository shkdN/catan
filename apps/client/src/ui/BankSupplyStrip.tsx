import type { Resource } from '@catan/shared'
import { RESOURCES } from '@catan/shared'
import { ResourceGlyph } from './ResourceGlyph'

type Props = {
  bank: Record<Resource, number>
}

export function BankSupplyStrip({ bank }: Props) {
  return (
    <section className="bank-strip" aria-label="Bank supply">
      <header className="bank-strip-header">Bank</header>
      <div className="bank-strip-row">
        {RESOURCES.map((r) => {
          const n = bank[r] ?? 0
          return (
            <div key={r} className="bank-strip-cell" title={r}>
              <span className="bank-strip-count">{n}</span>
              <ResourceGlyph resource={r} size={18} strokeWidth={2} />
            </div>
          )
        })}
      </div>
    </section>
  )
}
