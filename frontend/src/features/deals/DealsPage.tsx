import { BriefcaseBusiness } from 'lucide-react'
import { useMemo } from 'react'
import { useDeals } from '../../api/hooks'
import type { Deal } from '../../api/types'
import type { Column } from '../../components/DataTable'
import { Label, Late } from '../../components/labels'
import { ListPage } from '../../components/ListPage'
import { useMeta } from '../../components/Shell'
import { formatDate } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { DealForm } from './DealForm'

const searchIn = (d: Deal) => [d.name, d.organization_name, d.main_contact_name, d.stage]

export function DealsPage() {
  const { stages } = useMeta()
  const columns = useMemo<Column<Deal>[]>(
    () => [
      { id: 'name', name: 'Name', value: (d) => d.name, width: 22 },
      { id: 'organization', name: 'Organization', value: (d) => d.organization_name, width: 18 },
      { id: 'contact', name: 'Main contact', value: (d) => d.main_contact_name, width: 14 },
      {
        id: 'stage',
        name: 'Stage',
        value: (d) => stages.findIndex((stage) => stage.name === d.stage),
        show: (d) => <Label name={d.stage} />,
        width: 11,
      },
      {
        id: 'value',
        name: 'Value',
        value: (d) => d.value,
        show: (d) => d.value !== null && formatMoney(d.value),
        number: true,
        width: 10,
      },
      {
        id: 'probability',
        name: 'Probability',
        value: (d) => d.probability,
        show: (d) => `${d.probability}%`,
        number: true,
        width: 9,
      },
      {
        id: 'close',
        name: 'Close date',
        value: (d) => d.close_date,
        show: (d) => <CloseDate deal={d} />,
        number: true,
        width: 16,
      },
    ],
    [stages],
  )
  return (
    <ListPage
      title="Deals"
      kind="deal"
      Icon={BriefcaseBusiness}
      empty="Add a piece of work you hope to win, and follow it from New to Won."
      records={useDeals()}
      columns={columns}
      searchIn={searchIn}
      form={({ record, onClose }) => <DealForm deal={record} onClose={onClose} />}
    />
  )
}

function CloseDate({ deal }: { deal: Deal }) {
  return (
    deal.close_date && (
      <span className="inline-flex items-center gap-2">
        {deal.late && <Late />}
        {formatDate(deal.close_date)}
      </span>
    )
  )
}
