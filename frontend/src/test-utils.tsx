/** What the component tests share: a stand-in for the backend, some records, and the app at an address. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'
import type { Contact, Dashboard, Deal, Meta, Organization } from './api/types'
import { SignInGate } from './auth/SignInGate'
import { routes } from './routes'

export const META: Meta = {
  today: '2026-10-15',
  stages: [
    { name: 'New', probability: 10, open: true },
    { name: 'Qualified', probability: 25, open: true },
    { name: 'Proposal', probability: 50, open: true },
    { name: 'Negotiation', probability: 75, open: true },
    { name: 'Won', probability: 100, open: false },
    { name: 'Lost', probability: 0, open: false },
  ],
}

export const aDeal = (changes: Partial<Deal> = {}): Deal => ({
  id: 1,
  name: 'Fleet renewal',
  organization_id: 1,
  organization_name: 'Harbor Foods',
  main_contact_id: 1,
  main_contact_name: 'Maria Lopez',
  stage: 'Proposal',
  value: 12_000,
  probability: 50,
  close_date: '2026-11-20',
  position: 0,
  late: false,
  added_by: null,
  changed_by: null,
  ...changes,
})

export const aContact = (changes: Partial<Contact> = {}): Contact => ({
  id: 1,
  name: 'Maria Lopez',
  email: 'maria@harborfoods.example',
  phone: '555 0100',
  job_title: 'Buyer',
  organization_id: 1,
  organization_name: 'Harbor Foods',
  status: 'Qualified',
  last_activity: '2026-10-01',
  added_by: null,
  changed_by: null,
  ...changes,
})

export const anOrganization = (changes: Partial<Organization> = {}): Organization => ({
  id: 1,
  name: 'Harbor Foods',
  website: 'harborfoods.example',
  industry: 'Food',
  notes: 'Buys in spring.',
  contact_count: 1,
  deal_count: 1,
  open_value: 12_000,
  added_by: null,
  changed_by: null,
  ...changes,
})

export const aDashboard = (changes: Partial<Dashboard> = {}): Dashboard => ({
  empty: false,
  won_this_month: 0,
  won_last_month: 0,
  open_value: 0,
  open_count: 0,
  late_count: 0,
  expected_revenue: 0,
  win_rate: null,
  won_count: 0,
  closed_count: 0,
  months: [],
  open_stages: [],
  funnel: [],
  follow_ups: [],
  recent: [],
  ...changes,
})

/** A reply that isn't a plain success, such as `failure(422, 'Check the highlighted fields.')`. */
export const failure = (status: number, message: string, fields: Record<string, string> = {}) =>
  new Response(JSON.stringify({ message, fields }), { status, headers: { 'content-type': 'application/json' } })

export interface Sent {
  method: string
  path: string
  body: unknown
}

/**
 * Answers requests from `replies`, keyed like 'GET /deals'. `GET /meta` is there already. Change
 * `replies` to change later answers. Anything not listed is a 404. `sent` lists what was asked.
 */
export function fakeBackend(replies: Record<string, unknown> = {}) {
  const all: Record<string, unknown> = { 'GET /meta': META, ...replies }
  const sent: Sent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      const method = options.method ?? 'GET'
      const path = url.replace(/^\/api/, '')
      sent.push({ method, path, body: options.body ? JSON.parse(String(options.body)) : undefined })
      const key = `${method} ${path}`
      if (!(key in all)) return failure(404, "That record doesn't exist.")
      const reply = all[key]
      if (reply instanceof Response) return reply.clone()
      if (reply === null) return new Response(null, { status: 204 })
      return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } })
    }),
  )
  return { replies: all, sent }
}

/** Things browsers have and jsdom doesn't, which the charts, the board and the router use. */
function stubBrowser() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('scrollTo', () => {})
}

/** The whole app, opened at an address. Call `fakeBackend` first. */
export function showApp(address = '/') {
  stubBrowser()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [address] })
  const view = render(
    <QueryClientProvider client={client}>
      <SignInGate>
        <RouterProvider router={router} />
      </SignInGate>
    </QueryClientProvider>,
  )
  return { ...view, user: userEvent.setup(), router }
}
