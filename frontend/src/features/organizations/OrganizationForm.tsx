import { useState } from 'react'
import { request } from '../../api/client'
import { useRefresh } from '../../api/hooks'
import type { Organization } from '../../api/types'
import { NotesField, TextField } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { say } from '../../components/messages'
import { onlyChanges } from '../../lib/forms'

interface Props {
  /** The organization to edit, or nothing to add one. */
  organization?: Organization
  onClose: () => void
}

export function OrganizationForm({ organization, onClose }: Props) {
  const refresh = useRefresh()
  const [defaults] = useState({
    name: organization?.name ?? '',
    website: organization?.website ?? '',
    industry: organization?.industry ?? '',
    notes: organization?.notes ?? '',
  })
  return (
    <FormDialog
      title={organization ? 'Edit organization' : 'Add organization'}
      action={organization ? 'Save organization' : 'Add organization'}
      defaults={defaults}
      save={(values) =>
        organization
          ? request<Organization>('PATCH', `/organizations/${organization.id}`, onlyChanges(values, defaults))
          : request<Organization>('POST', '/organizations', values)
      }
      onSaved={({ name }) => {
        say(`${name} ${organization ? 'saved' : 'added'}.`)
        void refresh()
      }}
      onClose={onClose}
    >
      <TextField name="name" label="Name" required />
      <div data-half>
        <TextField name="website" label="Website" />
      </div>
      <div data-half>
        <TextField name="industry" label="Industry" />
      </div>
      <NotesField name="notes" label="Notes" />
    </FormDialog>
  )
}
