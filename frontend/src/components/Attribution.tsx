import type { Attributed } from '../api/types'

/** Who added a record and who last changed it. Either is left out when there's nobody to name. */
export function Attribution({ added_by, changed_by }: Attributed) {
  if (!added_by && !changed_by) return null
  const line = [added_by && `Added by ${added_by}.`, changed_by && `Last changed by ${changed_by}.`]
  return <p className="-mt-2 mb-4 text-small text-quiet wrap-anywhere">{line.filter(Boolean).join(' ')}</p>
}
