import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Month } from '../../api/types'
import { formatMonth, plural } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { AXIS, GRID, monthTip, TICK } from './chart'

const Tip = monthTip(
  ({ count }) => `${plural(count, 'deal')} won`,
  ({ value }) => formatMoney(value),
)

export default function DealsWonChart({ months, height }: { months: Month[]; height: number }) {
  const none = months.every((month) => month.count === 0)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={months} title="Deals won by month" margin={{ top: 12, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis
          {...AXIS}
          dataKey="month"
          tickFormatter={formatMonth}
          tickMargin={8}
          tick={{ ...TICK, fontSize: 11.5 }}
        />
        <YAxis {...AXIS} width={28} tickMargin={8} allowDecimals={false} domain={[0, none ? 4 : 'auto']} />
        <Tooltip content={Tip} cursor={{ fill: 'var(--color-page)' }} isAnimationActive={false} />
        <Bar dataKey="count" fill="var(--color-ink)" maxBarSize={16} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
