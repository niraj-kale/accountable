import { useState } from 'react'
import type { Contact, Organization } from '../../api/types'
import { Linked, TextLink } from '../../components/Details'
import { Label } from '../../components/labels'
import { ContactForm } from './ContactForm'

export function LinkedContacts({ contacts, organization }: { contacts: Contact[]; organization: Organization }) {
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Linked title="Contacts" adds="contact" onAdd={() => setAdding(true)} empty="No contacts yet.">
        {contacts.map((contact) => (
          <li key={contact.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate" title={contact.name}>
                <TextLink to={`/contacts/${contact.id}`}>{contact.name}</TextLink>
              </span>
              {contact.job_title && <span className="block truncate text-small text-quiet">{contact.job_title}</span>}
            </span>
            <Label name={contact.status} />
          </li>
        ))}
      </Linked>
      {adding && <ContactForm start={{ organization }} onClose={() => setAdding(false)} />}
    </>
  )
}
