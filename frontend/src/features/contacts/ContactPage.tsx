import { useContact } from '../../api/hooks'
import { Details, TextLink } from '../../components/Details'
import { Label } from '../../components/labels'
import { RecordPage } from '../../components/RecordPage'
import { Timeline } from '../activities/Timeline'
import { LinkedDeals } from '../deals/LinkedDeals'
import { ContactForm } from './ContactForm'

export function ContactPage() {
  return (
    <RecordPage
      kind="contact"
      useRecord={useContact}
      labels={(contact) => <Label name={contact.status} />}
      form={(contact, onClose) => <ContactForm contact={contact} onClose={onClose} />}
    >
      {(contact) => (
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3.5">
          <div className="grid gap-3.5">
            <Details
              items={[
                [
                  'Organization',
                  contact.organization_id && (
                    <TextLink to={`/organizations/${contact.organization_id}`}>{contact.organization_name}</TextLink>
                  ),
                ],
                ['Job title', contact.job_title],
                ['Email', contact.email && <Outside href={`mailto:${contact.email}`}>{contact.email}</Outside>],
                ['Phone', contact.phone && <Outside href={`tel:${contact.phone}`}>{contact.phone}</Outside>],
              ]}
            />
            <LinkedDeals deals={contact.deals} start={{ main_contact: contact }} />
          </div>
          <Timeline kind="contact" id={contact.id} />
        </div>
      )}
    </RecordPage>
  )
}

/** Opens the computer's own email or phone app. */
function Outside({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} className="font-medium text-cerulean-deep hover:underline">
      {children}
    </a>
  )
}
