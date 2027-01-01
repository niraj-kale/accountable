import { screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'
import type { FollowUp, FollowUpGroup, FunnelStage } from '../../api/types'
import { aDashboard, failure, fakeBackend, showApp } from '../../test-utils'

afterEach(() => {
  // Messages outlive the page that showed them.
  toast.dismiss()
  vi.unstubAllGlobals()
})

const FUNNEL: FunnelStage[] = [{ stage: 'New', value: 0, carried_on: null }]
const MONTHS = [{ month: '2026-10-01', value: 0, count: 0 }]

const aFollowUp = (id: number, changes: Partial<FollowUp> = {}): FollowUp => ({
  id,
  on: '2026-10-15',
  group: 'Today',
  what: `Call number ${id}`,
  contact_id: 7,
  deal_id: null,
  name: 'Maria Lopez',
  organization_name: 'Harbor Foods',
  ...changes,
})

const aDashboardWith = (followUps: FollowUp[]) => aDashboard({ follow_ups: followUps, months: MONTHS, funnel: FUNNEL })

const QUOTE = aFollowUp(3, { what: 'Send the quote', group: 'Overdue', on: '2026-10-12' })
const CONTRACT = aFollowUp(4, { what: 'Check the contract', group: 'Overdue', on: '2026-10-14' })

async function showFollowUps(followUps: FollowUp[]) {
  const backend = fakeBackend({ 'GET /dashboard': aDashboardWith(followUps) })
  const app = showApp('/')
  const panel = await screen.findByRole('region', { name: 'Follow-ups' })
  return { ...backend, ...app, panel: within(panel) }
}

const headings = () =>
  within(screen.getByRole('region', { name: 'Follow-ups' }))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)

const title = () => screen.getByRole('heading', { level: 1 })

const markDone = (what: string) => screen.getByRole('checkbox', { name: `Mark done: ${what}` })

it('says how to get follow-ups when there are none', async () => {
  const { panel } = await showFollowUps([])
  expect(panel.getByText('No follow-ups to do. Set a date when you log a call, note or email.')).toBeInTheDocument()
  expect(panel.queryByRole('checkbox')).not.toBeInTheDocument()
})

it('groups them by when they are due, each with its count, leaving out empty groups', async () => {
  const groups: FollowUpGroup[] = ['Overdue', 'Overdue', 'Today', 'Next week', 'Later']
  await showFollowUps(groups.map((group, place) => aFollowUp(place + 1, { group })))
  expect(headings()).toEqual(['Overdue 2', 'Today 1', 'Next week 1', 'Later 1'])
})

it('shows what to do, who with, the date, and how late an overdue one is', async () => {
  const { panel } = await showFollowUps([
    QUOTE,
    CONTRACT,
    aFollowUp(5, { group: 'This week', on: '2026-10-16', organization_name: null }),
  ])
  const [quote, contract, later] = panel.getAllByRole('listitem')
  expect(quote).toHaveTextContent('Send the quote')
  expect(quote).toHaveTextContent('Maria Lopez, Harbor Foods')
  expect(quote).toHaveTextContent('Oct 12, 2026')
  expect(quote).toHaveTextContent('3 days late')
  expect(contract).toHaveTextContent('1 day late')
  expect(later).toHaveTextContent('Oct 16, 2026')
  expect(later).not.toHaveTextContent('late')
  expect(later).not.toHaveTextContent('Harbor Foods')
})

it.each([
  ['a contact', { contact_id: 7, deal_id: null }, '/contacts/7'],
  ['a deal', { contact_id: null, deal_id: 5 }, '/deals/5'],
])('links a follow-up on %s to its page', async (_, about, address) => {
  const { user, router } = await showFollowUps([aFollowUp(1, about)])
  await user.click(screen.getByRole('link', { name: 'Call number 1' }))
  expect(router.state.location.pathname).toBe(address)
})

it('shows 8, with a button to show the rest and to show fewer again', async () => {
  const many = Array.from({ length: 11 }, (_, place) => aFollowUp(place + 1, { group: place < 6 ? 'Today' : 'Later' }))
  const { panel, user } = await showFollowUps(many)
  expect(panel.getAllByRole('listitem')).toHaveLength(8)
  expect(headings()).toEqual(['Today 6', 'Later 5'])
  await user.click(panel.getByRole('button', { name: 'Show all 11 follow-ups' }))
  expect(panel.getAllByRole('listitem')).toHaveLength(11)
  await user.click(panel.getByRole('button', { name: 'Show fewer' }))
  expect(panel.getAllByRole('listitem')).toHaveLength(8)
})

it('has no button to show more when all 8 fit', async () => {
  const { panel } = await showFollowUps(Array.from({ length: 8 }, (_, place) => aFollowUp(place + 1)))
  expect(panel.getAllByRole('listitem')).toHaveLength(8)
  expect(panel.queryByRole('button', { name: /^Show/ })).not.toBeInTheDocument()
})

it('takes one marked done off the list, and puts it back on Undo', async () => {
  const { user, replies, sent } = await showFollowUps([QUOTE, CONTRACT])
  expect(title()).toHaveTextContent('2 follow-ups are overdue.')
  replies['PATCH /activities/3'] = {}
  replies['GET /dashboard'] = aDashboardWith([CONTRACT])

  await user.click(markDone('Send the quote'))
  expect(await screen.findByText('Send the quote marked done.')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Send the quote' })).not.toBeInTheDocument()
  expect(headings()).toEqual(['Overdue 1'])
  expect(title()).toHaveTextContent('1 follow-up is overdue.')
  expect(sent).toContainEqual({ method: 'PATCH', path: '/activities/3', body: { done: true } })

  replies['GET /dashboard'] = aDashboardWith([QUOTE, CONTRACT])
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByRole('link', { name: 'Send the quote' })).toBeInTheDocument()
  expect(headings()).toEqual(['Overdue 2'])
  expect(title()).toHaveTextContent('2 follow-ups are overdue.')
  expect(sent).toContainEqual({ method: 'PATCH', path: '/activities/3', body: { done: false } })
})

it('puts one back and says why when marking it done fails', async () => {
  const { user, replies } = await showFollowUps([QUOTE])
  replies['PATCH /activities/3'] = failure(500, 'Something went wrong in Accountable.')
  await user.click(markDone('Send the quote'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
  expect(screen.getByRole('link', { name: 'Send the quote' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
})

it('says why when Undo fails, and leaves it marked done', async () => {
  const { user, replies } = await showFollowUps([QUOTE])
  replies['PATCH /activities/3'] = {}
  replies['GET /dashboard'] = aDashboardWith([])
  await user.click(markDone('Send the quote'))
  const undo = await screen.findByRole('button', { name: 'Undo' })

  replies['PATCH /activities/3'] = failure(404, "That record doesn't exist.")
  await user.click(undo)
  expect(await screen.findByRole('alert')).toHaveTextContent("That record doesn't exist.")
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Send the quote' })).not.toBeInTheDocument())
})
