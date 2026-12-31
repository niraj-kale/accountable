import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import { request } from './client'
import type {
  Contact,
  ContactPage,
  Dashboard,
  Deal,
  DeletePreview,
  Entry,
  Meta,
  Organization,
  OrganizationPage,
} from './types'

/** The three kinds of record with a table and a page of their own. */
export type Kind = 'organization' | 'contact' | 'deal'

function useLoad<T>(...key: (string | number)[]) {
  return useQuery({ queryKey: key, queryFn: () => request<T>('GET', `/${key.join('/')}`) })
}

const MINUTE = 60_000

/**
 * Today's date and the stages. Query loads things again only when a hidden window comes back, so a
 * window left in view overnight has to check the day for itself. When it's a new one, everything
 * else is loaded again too, because what's late or overdue depends on it.
 */
export function useMetaQuery() {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => request<Meta>('GET', '/meta'), refetchInterval: MINUTE })
  const refresh = useRefresh()
  const { refetch } = meta
  const today = meta.data?.today
  const shown = useRef(today)

  useEffect(() => {
    const check = () => void refetch()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [refetch])

  useEffect(() => {
    if (shown.current !== undefined && shown.current !== today) void refresh()
    shown.current = today
  }, [today, refresh])
  return meta
}

export const useOrganizations = () => useLoad<Organization[]>('organizations')
export const useOrganization = (id: number) => useLoad<OrganizationPage>('organizations', id)

export const useContacts = () => useLoad<Contact[]>('contacts')
export const useContact = (id: number) => useLoad<ContactPage>('contacts', id)

/** The one list of deals that the board and the Deals table share. */
export const useDeals = () => useLoad<Deal[]>('deals')
export const useDeal = (id: number) => useLoad<Deal>('deals', id)

export const useTimeline = (kind: 'contact' | 'deal', id: number) => useLoad<Entry[]>(`${kind}s`, id, 'timeline')

export const useDashboard = () => useLoad<Dashboard>('dashboard')

export const useDeletePreview = (kind: Kind, id: number) => useLoad<DeletePreview>(`${kind}s`, id, 'delete-preview')

/**
 * Call after any change. Everything on screen is loaded again, and everything else is dropped, so
 * no old figure is ever shown. A record that was just deleted is left out, since it's gone.
 */
export function useRefresh() {
  const client = useQueryClient()
  return useCallback(
    async (deleted?: { kind: Kind; id: number }) => {
      const isDeleted = (key: readonly unknown[]) =>
        deleted !== undefined && key[0] === `${deleted.kind}s` && key[1] === deleted.id
      client.removeQueries({ type: 'inactive', predicate: (query) => query.queryKey[0] !== 'meta' })
      await client.invalidateQueries({ predicate: (query) => !isDeleted(query.queryKey) })
      client.removeQueries({ type: 'inactive', predicate: (query) => isDeleted(query.queryKey) })
    },
    [client],
  )
}
