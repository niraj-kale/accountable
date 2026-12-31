/** What's in a box that finds records: one that exists, a new one to add with the form, or text not settled yet. */
export interface Picked {
  id: number | null
  text: string
  isNew: boolean
}

export const NOTHING: Picked = { id: null, text: '', isNew: false }

export const picked = (id: number | null, name: string | null): Picked =>
  id === null ? NOTHING : { id, text: name ?? '', isNew: false }

/** What a form sends to the API. */
export type Body = Record<string, string | number | null>

export function linkTo(field: 'organization' | 'main_contact', { id, text, isNew }: Picked): Body {
  return isNew ? { [`new_${field}`]: text } : { [`${field}_id`]: id }
}

/** An edit sends only what changed. */
export function onlyChanges(body: Body, before: Body): Body {
  return Object.fromEntries(Object.entries(body).filter(([field, value]) => value !== before[field]))
}
