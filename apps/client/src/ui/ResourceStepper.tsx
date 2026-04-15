import type { Resource } from '@catan/shared'
import { RESOURCES } from '@catan/shared'
import { Minus, Plus } from 'lucide-react'
import { ResourceGlyph } from './ResourceGlyph'

type Props = {
  values: Record<Resource, number>
  max: Record<Resource, number>
  onChange: (r: Resource, next: number) => void
  disabled?: boolean
}

export function ResourceStepper({ values, max, onChange, disabled }: Props) {
  return (
    <div className="resource-stepper">
      {RESOURCES.map((r) => {
        const v = values[r] ?? 0
        const m = max[r] ?? 0
        return (
          <div key={r} className="resource-stepper-row">
            <ResourceGlyph
              resource={r}
              size={18}
              strokeWidth={2}
              className="resource-stepper-icon"
            />
            <span className="resource-stepper-label">{r}</span>
            <button
              type="button"
              className="resource-stepper-btn"
              disabled={disabled || v <= 0}
              aria-label={`Decrease ${r}`}
              onClick={() => onChange(r, Math.max(0, v - 1))}
            >
              <Minus size={16} />
            </button>
            <span className="resource-stepper-val">{v}</span>
            <button
              type="button"
              className="resource-stepper-btn"
              disabled={disabled || v >= m}
              aria-label={`Increase ${r}`}
              onClick={() => onChange(r, Math.min(m, v + 1))}
            >
              <Plus size={16} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
