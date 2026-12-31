import { useState, type ComponentProps } from 'react'
import type { Deal } from '../../api/types'
import { Linked, TextLink } from '../../components/Details'
import { Label, Late } from '../../components/labels'
import { formatDate } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { DealForm } from './DealForm'

interface Props {
  deals: Deal[]
  /** What a deal added here starts with, so it's already linked. */
  start: ComponentProps<typeof DealForm>['start']
}

export function LinkedDeals({ deals, start }: Props) {
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Linked title="Deals" adds="deal" onAdd={() => setAdding(true)} empty="No deals yet.">
        {deals.map((deal) => (
          <li key={deal.id} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate" title={deal.name}>
                <TextLink to={`/deals/${deal.id}`}>{deal.name}</TextLink>
              </span>
              <span className="figures text-small">{deal.value === null ? '' : formatMoney(deal.value)}</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-small text-quiet">
              <Label name={deal.stage} />
              {deal.late && <Late />}
              {deal.close_date && <span className="figures ml-auto">{formatDate(deal.close_date)}</span>}
            </div>
          </li>
        ))}
      </Linked>
      {adding && <DealForm start={start} onClose={() => setAdding(false)} />}
    </>
  )
}
