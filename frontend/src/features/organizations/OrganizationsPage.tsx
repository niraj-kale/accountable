import { Building2 } from 'lucide-react'
import { useOrganizations } from '../../api/hooks'
import type { Organization } from '../../api/types'
import type { Column } from '../../components/DataTable'
import { ListPage } from '../../components/ListPage'
import { formatMoney } from '../../lib/money'
import { OrganizationForm } from './OrganizationForm'
import { siteName } from './website'

const columns: Column<Organization>[] = [
  { id: 'name', name: 'Name', value: (o) => o.name, width: 26 },
  { id: 'industry', name: 'Industry', value: (o) => o.industry, width: 20 },
  { id: 'website', name: 'Website', value: (o) => o.website && siteName(o.website), width: 21 },
  { id: 'contacts', name: 'Contacts', value: (o) => o.contact_count, number: true, width: 8 },
  { id: 'deals', name: 'Deals', value: (o) => o.deal_count, number: true, width: 7 },
  {
    id: 'open',
    name: 'Open pipeline',
    value: (o) => o.open_value,
    show: (o) => formatMoney(o.open_value),
    number: true,
    width: 13,
  },
]
const searchIn = (o: Organization) => [o.name, o.industry, o.website]

export function OrganizationsPage() {
  return (
    <ListPage
      title="Organizations"
      kind="organization"
      Icon={Building2}
      empty="Add the companies you sell to, then link their contacts and deals."
      records={useOrganizations()}
      columns={columns}
      searchIn={searchIn}
      form={({ record, onClose }) => <OrganizationForm organization={record} onClose={onClose} />}
    />
  )
}
