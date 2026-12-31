import { useOrganization } from '../../api/hooks'
import { Details } from '../../components/Details'
import { RecordPage } from '../../components/RecordPage'
import { formatMoney } from '../../lib/money'
import { LinkedContacts } from '../contacts/LinkedContacts'
import { LinkedDeals } from '../deals/LinkedDeals'
import { OrganizationForm } from './OrganizationForm'
import { siteName } from './website'

export function OrganizationPage() {
  return (
    <RecordPage
      kind="organization"
      useRecord={useOrganization}
      form={(organization, onClose) => <OrganizationForm organization={organization} onClose={onClose} />}
    >
      {(organization) => (
        <div className="grid grid-cols-3 items-start gap-3.5">
          <Details
            items={[
              ['Industry', organization.industry],
              [
                'Website',
                organization.website && (
                  <a
                    href={organization.website}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-cerulean-deep hover:underline"
                  >
                    {siteName(organization.website)}
                  </a>
                ),
              ],
              ['Open pipeline', <span className="figures">{formatMoney(organization.open_value)}</span>],
              ['Notes', organization.notes],
            ]}
          />
          <LinkedContacts contacts={organization.contacts} organization={organization} />
          <LinkedDeals deals={organization.deals} start={{ organization }} />
        </div>
      )}
    </RecordPage>
  )
}
