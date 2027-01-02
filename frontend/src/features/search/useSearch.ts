import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { request } from '../../api/client'

export interface Found {
  id: number
  name: string
  /** Tells apart two with the same name. */
  detail: string | null
}

export interface FoundGroup {
  items: Found[]
  /** How many matched beyond the ones listed. */
  more: number
}

interface Results {
  organizations: FoundGroup
  contacts: FoundGroup
  deals: FoundGroup
}

async function search(typed: string) {
  const results = await request<Results>('GET', `/search?q=${encodeURIComponent(typed)}`)
  return { ...results, typed }
}

/**
 * What matches the text in the box. The last results stay while the next ones load, so `typed` on
 * the results says which text they are for.
 */
export function useSearch(typed: string) {
  const query = useQuery({
    queryKey: ['search', typed],
    queryFn: () => search(typed),
    enabled: typed !== '',
    placeholderData: keepPreviousData,
  })
  // Query would keep showing the last results for an empty box.
  return typed ? { results: query.data, error: query.error } : { results: undefined, error: null }
}
