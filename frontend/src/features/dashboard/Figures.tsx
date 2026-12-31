import type { ReactNode } from 'react'
import type { Dashboard } from '../../api/types'
import { plural } from '../../lib/format'
import { formatMoney } from '../../lib/money'

export function Figures({ figures }: { figures: Dashboard }) {
  const { win_rate, won_count, closed_count, open_count, late_count } = figures
  return (
    <dl className="grid content-between gap-4">
      <Figure name="Revenue won this month" value={formatMoney(figures.won_this_month)}>
        <span className="figures">{formatMoney(figures.won_last_month)}</span> last month
      </Figure>
      <Figure name="Open pipeline" value={formatMoney(figures.open_value)}>
        {plural(open_count, 'open deal')}, {late_count.toLocaleString('en-US')} late
      </Figure>
      <Figure name="Expected revenue" value={formatMoney(figures.expected_revenue)}>
        Value times probability
      </Figure>
      <Figure name="Win rate" value={win_rate === null ? 'None yet' : `${win_rate}%`}>
        {win_rate === null
          ? 'Nothing closed in 12 months'
          : `${won_count.toLocaleString('en-US')} of ${closed_count.toLocaleString('en-US')} closed in 12 months`}
      </Figure>
    </dl>
  )
}

function Figure({ name, value, children }: { name: string; value: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-small font-medium">{name}</dt>
      <dd>
        <span className="figures block text-figure leading-tight font-semibold">{value}</span>
        <span className="block text-small text-quiet">{children}</span>
      </dd>
    </div>
  )
}
