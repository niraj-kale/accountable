import type { FollowUp } from '../../api/types'

type About = Pick<FollowUp, 'contact_id' | 'deal_id' | 'name' | 'organization_name'>

export function pathTo({ contact_id, deal_id }: About): string {
  return contact_id === null ? `/deals/${deal_id}` : `/contacts/${contact_id}`
}

/** Maria Lopez, Harbor Foods */
export function about({ name, organization_name }: About): string {
  return organization_name ? `${name}, ${organization_name}` : name
}
