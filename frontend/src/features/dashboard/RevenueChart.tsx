import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Month } from '../../api/types'
import { formatMonth, plural } from '../../lib/format'
import { formatMoney, formatThousands } from '../../lib/money'
import { AXIS, GRID, monthTip } from './chart'

const Tip = monthTip(
  ({ value }) => formatMoney(value),
  ({ count }) => `${plural(count, 'deal')} won`,
)

export default function RevenueChart({ months, height }: { months: Month[]; height: number }) {
  const last = months.at(-1)!
  const none = months.every((month) => month.value === 0)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={months} title="Revenue won by month" margin={{ top: 26, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis {...AXIS} dataKey="month" tickFormatter={formatMonth} tickMargin={8} padding={{ left: 8, right: 8 }} />
        <YAxis {...AXIS} width={56} tickMargin={8} tickFormatter={formatThousands} domain={[0, none ? 1000 : 'auto']} />
        <Tooltip content={Tip} cursor={{ stroke: 'var(--color-field)' }} isAnimationActive={false} />
        <Area
          dataKey="value"
          type="linear"
          stroke="var(--color-ink)"
          strokeWidth={2.5}
          strokeLinejoin="round"
          fill="var(--color-ink)"
          fillOpacity={0.08}
          activeDot={{ r: 5, fill: 'var(--color-ink)', stroke: 'var(--color-panel)', strokeWidth: 2 }}
          isAnimationActive={false}
        />
        <ReferenceDot
          x={last.month}
          y={last.value}
          r={6}
          fill="var(--color-green)"
          stroke="var(--color-ink)"
          strokeWidth={2}
          label={<LastValue value={last.value} />}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** This month's total, kept inside the chart's right edge. */
function LastValue({ value, viewBox }: { value: number; viewBox?: { x: number; y: number; width: number } }) {
  if (!viewBox) return null
  return (
    <text
      x={viewBox.x + viewBox.width + 2}
      y={viewBox.y - 9}
      textAnchor="end"
      fill="var(--color-ink)"
      fontFamily="var(--font-mono)"
      fontSize={14}
      fontWeight={600}
      letterSpacing="-0.03em"
    >
      {formatMoney(value)}
    </text>
  )
}
