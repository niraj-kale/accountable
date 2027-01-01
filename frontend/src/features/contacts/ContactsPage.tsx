import { Users } from 'lucide-react'
import { useContacts } from '../../api/hooks'
import type { Contact } from '../../api/types'
import type { Column } from '../../components/DataTable'
import { Label } from '../../components/labels'
import { ListPage } from '../../components/ListPage'
import { formatDate } from '../../lib/format'
import { ContactForm } from './ContactForm'
import { STATUSES } from './statuses'

const columns: Column<Contact>[] = [
  { id: 'name', name: 'Name', value: (c) => c.name, width: 17 },
  {
    id: 'status',
    name: 'Status',
    value: (c) => STATUSES.indexOf(c.status),
    show: (c) => <Label name={c.status} />,
    width: 9,
  },
  { id: 'organization', name: 'Organization', value: (c) => c.organization_name, width: 17 },
  { id: 'job', name: 'Job title', value: (c) => c.job_title, width: 14 },
  { id: 'email', name: 'Email', value: (c) => c.email, width: 19 },
  { id: 'phone', name: 'Phone', value: (c) => c.phone, width: 11 },
  {
    id: 'last',
    name: 'Last activity',
    value: (c) => c.last_activity,
    show: (c) => c.last_activity && formatDate(c.last_activity),
    number: true,
    width: 11,
  },
]
const searchIn = (c: Contact) => [c.name, c.organization_name, c.job_title, c.email, c.phone]
const byStatus = { name: 'Status', options: STATUSES, of: (c: Contact) => c.status }

export function ContactsPage() {
  return (
    <ListPage
      title="Contacts"
      kind="contact"
      Icon={Users}
      empty="Add the people you deal with, starting with your next call."
      records={useContacts()}
      columns={columns}
      searchIn={searchIn}
      filter={byStatus}
      form={({ record, show, onClose }) => (
        <ContactForm
          contact={record}
          start={{ status: STATUSES.find((status) => status === show) }}
          onClose={onClose}
        />
      )}
    />
  )
}
