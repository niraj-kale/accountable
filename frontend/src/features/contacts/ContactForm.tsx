import { useState } from 'react'
import { request } from '../../api/client'
import { useRefresh } from '../../api/hooks'
import type { Contact, Organization, Status } from '../../api/types'
import { SelectField, TextField } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { say } from '../../components/messages'
import { linkTo, onlyChanges, picked, type Body, type Picked } from '../../lib/forms'
import { OrganizationPicker } from '../organizations/OrganizationPicker'
import { STATUSES } from './statuses'

interface Values {
  name: string
  organization: Picked
  job_title: string
  email: string
  phone: string
  status: Status
}

interface Props {
  /** The contact to edit, or nothing to add one. */
  contact?: Contact
  /** What a new contact starts with. */
  start?: { status?: Status; organization?: Pick<Organization, 'id' | 'name'> }
  onClose: () => void
}

export function ContactForm({ contact, start = {}, onClose }: Props) {
  const refresh = useRefresh()
  const [defaults] = useState(() => (contact ? valuesOf(contact) : newValues(start)))
  return (
    <FormDialog
      title={contact ? 'Edit contact' : 'Add contact'}
      action={contact ? 'Save contact' : 'Add contact'}
      defaults={defaults}
      save={(values) =>
        contact
          ? request<Contact>('PATCH', `/contacts/${contact.id}`, onlyChanges(toBody(values), toBody(defaults)))
          : request<Contact>('POST', '/contacts', toBody(values))
      }
      onSaved={({ name }) => {
        say(`${name} ${contact ? 'saved' : 'added'}.`)
        void refresh()
      }}
      onClose={onClose}
    >
      <TextField name="name" label="Name" required />
      <div data-half>
        <OrganizationPicker />
      </div>
      <div data-half>
        <TextField name="job_title" label="Job title" />
      </div>
      <div data-half>
        <TextField name="email" label="Email" type="email" />
      </div>
      <div data-half>
        <TextField name="phone" label="Phone" type="tel" />
      </div>
      <SelectField name="status" label="Status" options={STATUSES} />
    </FormDialog>
  )
}

function newValues({ status = 'Lead', organization }: NonNullable<Props['start']>): Values {
  return {
    name: '',
    organization: picked(organization?.id ?? null, organization?.name ?? null),
    job_title: '',
    email: '',
    phone: '',
    status,
  }
}

function valuesOf(contact: Contact): Values {
  return {
    name: contact.name,
    organization: picked(contact.organization_id, contact.organization_name),
    job_title: contact.job_title ?? '',
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    status: contact.status,
  }
}

function toBody({ organization, ...rest }: Values): Body {
  return { ...rest, ...linkTo('organization', organization) }
}
