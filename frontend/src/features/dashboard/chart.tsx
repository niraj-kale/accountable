import type { TooltipContentProps } from 'recharts'
import type { Month } from '../../api/types'
import { formatMonthAndYear } from '../../lib/format'

/** What both charts share. Colors come from theme.css. */
export const GRID = { stroke: 'var(--color-well)', vertical: false }
export const TICK = {
  fill: 'var(--color-quiet)',
  fontFamily: 'var(--font-mono)',
  fontSize: 12.5,
  letterSpacing: '-0.03em',
}
export const AXIS = { tick: TICK, tickLine: false, axisLine: false, interval: 0 } as const

/** Exact figures for the month under the pointer, or reached with the arrow keys. */
export function monthTip(main: (month: Month) => string, more: (month: Month) => string) {
  return function MonthTip({ active, payload }: Pick<TooltipContentProps, 'active' | 'payload'>) {
    const month = payload[0]?.payload as Month | undefined
    if (!active || !month) return null
    return (
      <div className="grid rounded-control bg-ink px-3 py-2 text-small text-on-ink shadow-lifted">
        <span className="opacity-80">{formatMonthAndYear(month.month)}</span>
        <strong className="figures text-strong">{main(month)}</strong>
        <span className="opacity-80">{more(month)}</span>
      </div>
    )
  }
}
