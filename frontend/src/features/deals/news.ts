import type { SavedDeal } from '../../api/types'

/** Said wherever a deal is won, since it also changes the contact. */
export function customerNews({ new_customer }: SavedDeal): string {
  return new_customer ? ` ${new_customer} is now a customer.` : ''
}
